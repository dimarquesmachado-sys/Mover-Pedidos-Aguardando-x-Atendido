'use strict';
/* lib/magalu-margem.js — A MARGEM DE UM PRODUTO NO MAGALU, NUM PREÇO (25/12/2026; a calculadora da Esteira).

   O dono: "e existe essa tabela de coparticipação de frete? como o Jodda faz?" — e mandou a tabela oficial. A regra das cobranças é de
   lib/magalu-cobrancas; aqui se junta o que é DA LOJA e sai a margem. Como no Jodda, o que muda de loja pra loja é MEDIDO nas vendas dela
   (o cofre do financeiro, lib/magalu-financeiro-cofre), nunca presumido:
     · o percentual do contrato: o da ficha da empresa (lib/checkout/config-empresa › magaluPct) ou, sem ele, o mais comum entre as vendas dos últimos
       120 dias. 25/12, a AMBTotal saía "MC ?" (o dono: "e magalu, pq não tá calculando … te passei ontem tb o contrato"): a venda com desconto paga
       menos (12,58% em vez de 14,80%) e, misturadas, nenhum percentual passava da metade. O contrato é o TETO: venda com desconto não o abaixa; se a
       maioria passar a pagar MAIS que ele, o contrato mudou, e vale o que se vê;
     · a tarifa por item: a mais comum entre as vendas de uma unidade (R$ 5,00 ou R$ 5,50 — é da CATEGORIA no Magalu, que não se vê aqui);
     · o nível do "Despacho no Prazo": o do mês mais recente em que a coparticipação cobrada o mostra (sem desconto ou 50%).
   A conta é a da entrega por Agência ou Coleta (o dono, 24/12: "pra balizar por cima, começa pela logística de envio do marketplace mesmo").
   O que não é certo vai em `aproximado`, e o número aparece com ≈. Sem o percentual, ou sem o peso de R$ 79 pra cima, não há número.
   28/12 — o dono: "faz considerar o desconto de 50% na nossa esteira!". Com `com50`, o frete da tabela sai pela metade, como se a loja estivesse acima de
   97% no Despacho no Prazo; se ela não está (ou não se sabe), o lucro com o frete cheio vem junto, em `sem50`: o desconto que não existe não some da tela. */
const M = require('./magalu-cobrancas');
const { margemUnitaria } = require('./agente-preco-margem');
const FLEX = require('./margem-no-flex');

const DIAS = 120, MIN_VENDAS = 3;
const AGENCIA = 'Agência Magalu';
const brl = (v) => 'R$ ' + v.toFixed(2).replace('.', ',');
const mesBr = (m) => m.slice(5, 7) + '/' + m.slice(0, 4);

/* o valor mais comum da lista → { valor, n, de } | null (precisa de MIN_VENDAS e de metade da lista) */
function maisComum(lista) {
  const c = new Map(); for (const v of lista) c.set(v, (c.get(v) || 0) + 1);
  const [valor, n] = Array.from(c).sort((a, b) => b[1] - a[1])[0] || [];
  return n >= MIN_VENDAS && n * 2 >= lista.length ? { valor, n, de: lista.length } : null;
}

/** As condições da loja, medidas nos registros do cofre. → { pct, tarifa, nivel } (cada um { valor, … } ou null) */
function condicoesDaLoja(registros, hoje) {
  const desde = new Date(Date.parse(hoje + 'T12:00:00Z') - DIAS * 86400000).toISOString().slice(0, 10);
  const vivos = (Array.isArray(registros) ? registros : []).filter((r) => r && r.dia && r.dia >= desde && r.dia <= hoje && r.cancelado !== true && r.venda > 0 &&
    !(r.devolucao > 0));   /* (Codex #1848) com devolução, a coparticipação já vem abatida do estorno: R$ 20,45 podia ser R$ 40,90 menos a metade devolvida, e não o nível de 50% */
  /* o Magalu cobra o % sobre o preço CHEIO menos o que a LOJA deu de desconto (docs/MAGALU-COBRANCAS.md): com o relatório lido, é essa a base. Sem isso a venda em
     promoção mostrava 15,3% ou 12,6% num contrato de 14,8% (Codex #1941) */
  const base = (r) => r.venda + (r.promocao || 0) - (r.desconto_loja || 0);
  const pct = maisComum(vivos.filter((r) => r.servicos > 0 && base(r) > 0).map((r) => Math.round(r.servicos / base(r) * 1000) / 10));
  const doDia = M.tarifasFixasDoDia(hoje) || [];
  const tarifa = maisComum(vivos.filter((r) => doDia.includes(r.tarifa_fixa)).map((r) => r.tarifa_fixa));
  const porMes = {};
  for (const r of vivos) {
    if (!r.liquidado || !(r.venda >= M.PISO_DA_TABELA) || !(r.coparticipacao > 0)) continue;
    /* (Codex #1853) o registro é do PEDIDO: dez peças de R$ 51,12 somam mais de R$ 79 mas pagam 4% cada uma (R$ 20,45, que parece a metade de R$ 40,90).
       Só ensina o nível o pedido de UMA unidade — a tarifa é por unidade, então a cobrada tem que ser a de uma só. */
    if (!(M.tarifasFixasDoDia(r.dia) || []).includes(r.tarifa_fixa)) continue;
    const niveis = Array.from(new Set(M.explicarCobrado(r.coparticipacao, r.dia).map((x) => x.nivel)));
    if (niveis.length === 1) (porMes[r.dia.slice(0, 7)] = porMes[r.dia.slice(0, 7)] || []).push(niveis[0]);
  }
  let nivel = null;
  for (const mes of Object.keys(porMes).sort().reverse()) {
    const l = porMes[mes], [valor, n] = ['sem', '25', '50'].map((v) => [v, l.filter((x) => x === v).length]).sort((a, b) => b[1] - a[1])[0];   /* o de 25% existiu até julho */
    if (n * 3 >= l.length * 2) { nivel = { valor, mes, n, de: l.length }; break; }
  }
  return { pct, tarifa, nivel };
}

const pctDaLoja = (loja) => { const m = loja.pct ? loja.pct.valor : null, c = Number(loja.contrato) > 0 ? Number(loja.contrato) : null; return c == null ? m : m != null && m > c ? m : c; };
/** o: { preco, custo, pesoG, cm3, aliquota, dia, loja (condicoesDaLoja + { contrato: % }), motoboy? (reais: a conta também no envio próprio, em `flex`),
 *       com50? (true: conta com os 50% de desconto no frete mesmo que a loja não os tenha; a conta com o que ela paga vem em `sem50`) }
 * → a resposta de um canal da calculadora */
function margemNoMagalu(o) {
  const loja = o.loja || {}, falta = [], incerto = [], avisos = [], pct = pctDaLoja(loja);
  if (pct == null) falta.push('o percentual do contrato do Magalu (não está na ficha da empresa, e as vendas dela não mostram um só)');
  const porItem = loja.tarifa ? loja.tarifa.valor : 5;
  const naTabela = o.preco >= M.PISO_DA_TABELA, pesoKg = M.pesoConsiderado(o);
  if (naTabela && pesoKg == null) falta.push('o peso do produto no cadastro do Bling (de R$ 79 pra cima o Magalu cobra o frete pelo peso)');
  /* o envio próprio não depende do peso nem da coparticipação: sai mesmo quando a conta pelo Magalu não fecha (Codex #1940) */
  const duvida = 'tarifa de ' + brl(porItem) + ' por item (é ' + brl(5) + ' ou ' + brl(5.5) + ', pela categoria no Magalu)', servicos = pct == null ? { ok: false } : M.servicos({ valorItens: o.preco, pctContrato: pct, dia: o.dia });
  const tarifa = servicos.ok ? Math.round((servicos.valor + porItem) * 100) / 100 : null;
  const flex = o.motoboy === undefined || tarifa == null ? {} : { flex: FLEX.noMagalu({ preco: o.preco, custo: o.custo, aliquota: o.aliquota, motoboy: o.motoboy }, tarifa, duvida) };
  if (falta.length) return Object.assign({ ok: false, falta }, flex);
  const linha = { precoUnitario: o.preco, unidades: 1, dia: o.dia, pesoKg };
  const daLoja = loja.nivel ? loja.nivel.valor : 'sem', contaCom50 = o.com50 === true && naTabela && daLoja !== '50', nivel = contaCom50 ? '50' : daLoja;
  const freteNo = (n) => M.coparticipacaoDaLinha(Object.assign({ entrega: AGENCIA, nivel: n }, linha));
  const frete = freteNo(nivel), freteDaLoja = freteNo(daLoja), full = M.coparticipacaoDaLinha(Object.assign({ entrega: 'Full' }, linha));
  if (!frete.ok || !freteDaLoja.ok || !servicos.ok) return Object.assign({ ok: false, falta: ['a conta do Magalu (' + (frete.motivo || freteDaLoja.motivo || servicos.motivo) + ')'] }, flex);
  incerto.push(duvida);
  let doNivel = null;   /* a dúvida do nível é da conta com o que a loja paga; a dos 50% diz que conta com eles */
  if (naTabela) {
    if (!loja.nivel) doNivel = 'frete sem o desconto de 50%: não sei o nível de Despacho no Prazo da loja';
    else if (loja.nivel.mes !== o.dia.slice(0, 7)) doNivel = 'frete ' + (daLoja === 'sem' ? 'sem desconto' : 'com o desconto de ' + daLoja + '%') + ', o nível de ' + mesBr(loja.nivel.mes);
    if (!(o.pesoG > 0)) incerto.push('frete só pelo tamanho da caixa: falta o peso no Bling');
    else if (!(o.cm3 > 0)) incerto.push('frete só pelo peso: caixa grande pode subir de faixa');
    avisos.push('frete pela tabela oficial do Magalu: ' + pesoKg.toFixed(2).replace('.', ',') + ' kg considerados, item ' + (o.preco > 199 ? 'acima de R$ 199' : 'de R$ 79 a R$ 199') + (nivel === 'sem' ? '' : ', com ' + nivel + '% de desconto'));
  } else avisos.push('frete: 4% do preço (item abaixo de R$ 79)');
  if (full.ok) avisos.push('no Full o frete seria ' + brl(full.valor));
  const conta = (valorDoFrete) => margemUnitaria({ preco: o.preco, custo: o.custo, aliquota: o.aliquota, folga_imposto_pp: 0,
    tarifa: { valor: tarifa, preco_ref: o.preco, fonte: 'o percentual do contrato e a tarifa por item do Magalu' },
    frete: { valor: valorDoFrete, preco_ref: o.preco, fonte: 'a política de coparticipação do Magalu' } });
  const m = conta(frete.valor); if (!m.ok) return { ok: false, falta: m.falta };
  const comA = (duvidaDoFrete) => [incerto[0]].concat(duvidaDoFrete || [], incerto.slice(1)).join('; ');
  const cheia = contaCom50 ? conta(freteDaLoja.valor) : null;
  const com50 = !cheia ? {} : { frete_texto: 'com 50% de desconto', sem50: { mc: cheia.mc, mc_pct: cheia.mc_pct, frete: freteDaLoja.valor, nivel: daLoja, sabido: !!loja.nivel && loja.nivel.mes === o.dia.slice(0, 7), aproximado: comA(doNivel) } };
  return { ok: true, preco: m.preco, mc: m.mc, mc_pct: m.mc_pct, componentes: m.componentes,
    partes: [{ nome: 'comissão ' + String(pct).replace('.', ',') + '%', valor: servicos.valor }, { nome: 'tarifa por item', valor: porItem }],
    aproximado: comA(contaCom50 ? 'frete contando com os 50% de desconto, ' + (loja.nivel ? 'que a loja não tem no nível de ' + mesBr(loja.nivel.mes) : 'sem saber se a loja os tem') : doNivel), nao_inclui: ['Ads', 'afiliado', 'campanha', 'cupom', 'a isenção de frete de Mercado, Suplementos e Pet Shop abaixo de R$ 199'], avisos, medido_em: loja,
    ...com50, ...flex };
}

module.exports = { condicoesDaLoja, margemNoMagalu, DIAS, MIN_VENDAS };
