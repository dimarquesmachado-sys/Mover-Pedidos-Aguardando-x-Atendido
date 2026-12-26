'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   AS COBRANÇAS DO MAGALU — o motor, numa peça só, pras três empresas (24/12/2026). Regras: docs/MAGALU-COBRANCAS.md.

   O dono, depois de mandar o Relatório de vendas do portal do Magalu da Girassol (jan a nov/2026, 457 pedidos) e ver que o
   dashboard errava a tarifa e o frete de praticamente todo pedido: "Vc tem q aprender com isso … O ano todo, mesmo te
   dando acesso, API, e o dashboard tudo errado. É problemático demais isso. Faça o conserto absoluto, total. Tem q
   replicar na GOOD e na AMB tb, entender o motor do Magalu e fazer valer pra todas empresas, lib multiempresa".

   O QUE O MAGALU DESCONTA DE UM PEDIDO (a tela "Ver cálculo de repasse e comissão" e o relatório fecham assim, ao centavo):
       líquido = valor dos itens − serviços do marketplace − tarifa fixa − coparticipação de frete
   1. SERVIÇOS DO MARKETPLACE (a "comissão"): um percentual do CONTRATO da empresa sobre o PREÇO CHEIO dos itens — o
      desconto à vista bancado pelo Magalu não reduz a base. Na Girassol, 14,80% (Tecnologia 9,6 + Intermediação 3,2 +
      MDR 2,0); Moda e Relógios 18%, Serviços 40%. De 28/01 a 12/04/2026 toda venda no Pix pagou 1,04 ponto a menos (13,76%).
   2. TARIFA FIXA: por UNIDADE, à parte do percentual. R$ 5,00 até 09/09/2026 (alguns produtos R$ 3,00); desde 10/09/2026,
      R$ 5,50 em parte dos produtos e R$ 5,00 no resto. É do PRODUTO (categoria no Magalu): a peça não adivinha — quem
      chama diz quanto aquele produto paga (do último pedido real dele); sem isso, não há tarifa.
   3. COPARTICIPAÇÃO DE FRETE, por LINHA do pedido:
      · item com preço unitário ABAIXO de R$ 79: nada até 30/06/2026; desde 01/07/2026, 4% do valor da linha na entrega por
        Agência Magalu (VAPT não cobrou em nenhuma das 13 vendas vistas);
      · item de R$ 79 pra cima: o valor CHEIO da tabela pra faixa de peso do pacote (igual pra qualquer estado, cobrado
        mesmo quando o comprador paga frete), com o desconto do nível de "Despacho no Prazo" DO MÊS: sem desconto, 25% ou 50%.
        Desde 01/07/2026 são DUAS tabelas, pelo preço do item — de R$ 79 a R$ 199 (os valores de antes) e acima de R$ 199 (mais
        cara) —, por faixa de peso: o maior entre o real e o cubado (TABELA_OFICIAL). No Full, 25% e 30% do valor cheio; e abaixo
        de R$ 79, 3%. Até junho as faixas de peso não são conhecidas: aí a peça recebe o valor cheio daquele produto.

   O QUE O DASHBOARD FAZIA (o erro que esta peça existe pra acabar): não contava a tarifa fixa; estimava o frete sempre com
   50% de desconto e pela tabela antiga, inclusive nos itens abaixo de R$ 79 (que pagam zero ou 4%); gravava como frete
   "real" o débito cheio do financeiro, que é o frete pago pelo comprador mais a parte da loja.

   NÚMERO ERRADO É PIOR QUE AUSENTE: o que não se sabe (percentual do contrato, tarifa fixa do produto, valor cheio da
   faixa, nível do mês) devolve ok:false com o motivo — nunca um padrão no lugar.
   A RÉGUA: em 24/12/2026 a peça foi conferida contra os 457 pedidos do relatório (as contagens estão no documento). O
   relatório real não fica no repositório, que é público; o teste usa pedidos INVENTADOS, com a conta feita fora da peça
   (scripts/fixtures/magalu-regua-inventada.json).
   ───────────────────────────────────────────────────────────────────────────── */

const _c = (v) => Math.round(v * 100 + 1e-6);   /* reais → centavos inteiros */
const _r = (c) => c / 100;
const _num = (x) => (typeof x === 'number' && isFinite(x) ? x : null);
const _dia = (d) => (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}/.test(d) ? d.slice(0, 10) : null);

/* o desconto das vendas no Pix (visto em 89 de 89 vendas no Pix da Girassol no intervalo) */
const PIX_DESCONTO = { de: '2026-01-28', ate: '2026-04-12', pontos: 1.04 };
/* tarifa fixa por unidade: os valores VISTOS em cada vigência (a peça avisa quando recebe outro) */
const TARIFA_FIXA = [
  { ate: '2026-09-09', valores: [5.00, 3.00] },
  { desde: '2026-09-10', valores: [5.00, 5.50] }
];
const PISO_DA_TABELA = 79;                       /* preço unitário a partir do qual a coparticipação é pela tabela de peso */
const QUATRO_POR_CENTO_DESDE = '2026-07-01';     /* abaixo do piso: zero antes, 4% da linha a partir daqui */
const PCT_ABAIXO_DO_PISO = 4;
const TABELA_NOVA_DESDE = '2026-07-01';
/* até junho, os valores CHEIOS vistos no relatório */
const TABELA_VISTA = { ate_2026_06: [35.90, 40.90, 42.90, 50.90, 77.90, 98.90, 111.90, 134.90] };
/* desde 01/07/2026: a TABELA OFICIAL (Universo Magalu, "Mudanças na Política de Coparticipação" — a página que o dono mandou em 25/12/2026:
   https://universo.magalu.com/blog/artigo/mudancapoliticacoparticipacao). `ate_kg` = o fim de cada faixa ("De 500gr a 1kg" → 1); a última é
   "Acima de 200kg". Conferida com as vendas de julho a novembro da Girassol: 65 de 66 linhas de R$ 79 pra cima caem na coluna do preço delas. */
const TABELA_OFICIAL = {
  ate_kg: [0.5, 1, 2, 5, 9, 13, 17, 23, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 170, 180, 190, 200, Infinity],
  de_79_a_199: [35.90, 40.90, 42.90, 50.90, 77.90, 98.90, 111.90, 134.90, 148.90, 159.90, 189.90, 197.90, 206.90, 215.90, 225.90, 235.90, 245.90, 256.90, 267.90, 279.90, 291.90, 304.90, 317.90, 331.90, 345.90, 360.90, 375.90],
  acima_de_199: [38.90, 44.90, 46.90, 54.90, 84.90, 106.90, 120.90, 145.90, 160.90, 172.90, 205.90, 213.90, 223.90, 233.90, 243.90, 254.90, 265.90, 277.90, 289.90, 302.90, 315.90, 329.90, 343.90, 358.90, 373.90, 389.90, 405.90]
};
const TETO_DA_FAIXA_DO_MEIO = 199;
const CUBAGEM = 167;                             /* kg por m³: "Peso: maior peso entre o real e o cubado" */
const NIVEIS = { sem: 1, 25: 0.75, 50: 0.5 };    /* o que a loja paga do valor cheio, pelo nível de Despacho no Prazo do mês */
/* no Fulfillment a loja paga a coluna FULL da tabela: 25% do cheio de R$ 79 a R$ 199 e 30% acima; abaixo de R$ 79, 3% */
const ENTREGA_FULL = /full|fulfil/i, PCT_ABAIXO_DO_PISO_FULL = 3, FULL_DO_MEIO = 0.25, FULL_DE_CIMA = 0.30;
const ENTREGA_SEM_OS_4 = /^vapt/i;               /* VAPT e VAPT Envio Próprio */

/**
 * Os serviços do marketplace de um pedido.
 * o: { valorItens (preço cheio × unidades), pctContrato (do contrato da empresa, ex.: 14.8), dia,
 *      pagamento (a forma — obrigatória de 28/01 a 12/04/2026, quando o Pix pagou menos) }
 * → { ok: true, valor, pct, avisos } | { ok: false, motivo }
 */
function servicos(o) {
  const x = o || {};
  const valor = _num(x.valorItens);
  if (valor == null || !(valor > 0)) return { ok: false, motivo: 'valor_dos_itens_invalido' };
  const pctC = _num(x.pctContrato);
  if (pctC == null || !(pctC > 0) || pctC >= 100) return { ok: false, motivo: 'sem_o_percentual_do_contrato' };
  const dia = _dia(x.dia);
  if (!dia) return { ok: false, motivo: 'dia_invalido' };
  let pct = pctC; const avisos = [];
  const noIntervaloDoPix = dia >= PIX_DESCONTO.de && dia <= PIX_DESCONTO.ate;
  const pagamento = String(x.pagamento == null ? '' : x.pagamento).trim().toLowerCase();
  /* (Codex #1733) no intervalo, o percentual DEPENDE da forma de pagamento: sem ela não se sabe se foram 14,80 ou 13,76 —
     tratar "não informado" como "não foi Pix" era um padrão no lugar do dado */
  if (noIntervaloDoPix && !pagamento) return { ok: false, motivo: 'sem_a_forma_de_pagamento' };
  if (pagamento === 'pix' && noIntervaloDoPix) {
    pct = Math.round((pctC - PIX_DESCONTO.pontos) * 100) / 100;
    avisos.push('venda no Pix entre ' + PIX_DESCONTO.de + ' e ' + PIX_DESCONTO.ate + ': ' + PIX_DESCONTO.pontos + ' ponto a menos');
  }
  return { ok: true, valor: _r(Math.round(_c(valor) * pct / 100 + 1e-6)), pct, avisos };
}

/** Os valores de tarifa fixa por unidade vistos na vigência do dia. */
function tarifasFixasDoDia(dia) {
  const d = _dia(dia);
  if (!d) return null;
  const v = TARIFA_FIXA.find((t) => (t.desde == null || d >= t.desde) && (t.ate == null || d <= t.ate));
  return v ? v.valores.slice() : null;
}

/**
 * A tarifa fixa de uma linha. o: { unidades, porUnidade (a do PRODUTO, do último pedido real dele), dia }
 * → { ok: true, valor, por_unidade, avisos } | { ok: false, motivo, valores_do_dia }
 */
function tarifaFixa(o) {
  const x = o || {};
  const un = x.unidades;
  if (!Number.isInteger(un) || un < 1) return { ok: false, motivo: 'unidades_invalidas' };
  const doDia = tarifasFixasDoDia(x.dia);
  if (!doDia) return { ok: false, motivo: 'dia_invalido' };
  const pu = _num(x.porUnidade);
  if (pu == null || pu < 0) return { ok: false, motivo: 'sem_a_tarifa_fixa_do_produto', valores_do_dia: doDia };
  const avisos = [];
  if (!doDia.some((v) => _c(v) === _c(pu))) avisos.push('tarifa fixa de R$ ' + pu.toFixed(2) + ' por unidade não é das vistas nessa data (' + doDia.map((v) => v.toFixed(2)).join(' ou ') + ')');
  return { ok: true, valor: _r(_c(pu) * un), por_unidade: pu, avisos };
}

/**
 * A coparticipação de frete de UMA linha do pedido (um produto × unidades).
 * o: { precoUnitario, unidades, dia, entrega ('Agência Magalu' | 'Full' | 'VAPT' | 'VAPT Envio Próprio'),
 *      cheio (o valor CHEIO da tabela pra faixa de peso do pacote) OU pesoKg (o do pacote, o maior entre o real e o cubado — só desde 01/07/2026),
 *      nivel ('sem' | '25' | '50' — o do mês; no Full não entra) }
 * → { ok: true, valor, regra: 'abaixo_do_piso' | 'tabela', avisos } | { ok: false, motivo }
 */
const ehVapt = (entrega) => /^vapt$/i.test(String(entrega == null ? '' : entrega).trim()), ehFull = (entrega) => ENTREGA_FULL.test(String(entrega == null ? '' : entrega));
function coparticipacaoDaLinha(o) {
  const x = o || {};
  const preco = _num(x.precoUnitario);
  if (preco == null || !(preco > 0)) return { ok: false, motivo: 'preco_invalido' };
  const un = x.unidades;
  if (!Number.isInteger(un) || un < 1) return { ok: false, motivo: 'unidades_invalidas' };
  const dia = _dia(x.dia);
  if (!dia) return { ok: false, motivo: 'dia_invalido' };
  const avisos = [];
  if (_c(preco) < _c(PISO_DA_TABELA)) {
    if (dia < QUATRO_POR_CENTO_DESDE) return { ok: true, valor: 0, regra: 'abaixo_do_piso', avisos };
    /* (Codex #1733) o rótulo da entrega é aparado antes de tudo: só espaços = não informado (nunca vira os 4%), ' VAPT ' é VAPT */
    const entrega = String(x.entrega == null ? '' : x.entrega).trim();
    if (!entrega) return { ok: false, motivo: 'sem_o_tipo_de_entrega' };
    if (ENTREGA_SEM_OS_4.test(entrega)) { avisos.push('entrega por VAPT: sem os 4% (13 de 13 vendas vistas)'); return { ok: true, valor: 0, regra: 'abaixo_do_piso', avisos }; }
    const pct = ENTREGA_FULL.test(entrega) ? PCT_ABAIXO_DO_PISO_FULL : PCT_ABAIXO_DO_PISO;
    return { ok: true, valor: _r(Math.round(_c(preco) * un * pct / 100 + 1e-6)), regra: 'abaixo_do_piso', avisos };
  }
  /* 26/12: o "VAPT" não paga coparticipação em preço nenhum (45 de 45 vendas fechadas da Girassol e da AMBTotal; o antigo "VAPT Envio Próprio" pagava a tabela) */
  if (ehVapt(x.entrega)) return { ok: true, valor: 0, regra: 'vapt', avisos };
  let cheio = _num(x.cheio);
  if (cheio == null && x.pesoKg != null) cheio = valorCheioPorPeso({ preco, pesoKg: x.pesoKg, dia });
  if (cheio == null || !(cheio > 0)) return { ok: false, motivo: 'sem_o_valor_cheio_da_faixa_de_peso' };
  if (dia >= TABELA_NOVA_DESDE && ENTREGA_FULL.test(String(x.entrega == null ? '' : x.entrega))) {
    return { ok: true, valor: _r(Math.round(_c(cheio) * (preco > TETO_DA_FAIXA_DO_MEIO ? FULL_DE_CIMA : FULL_DO_MEIO) + 1e-6)), regra: 'tabela', avisos };
  }
  const fator = NIVEIS[String(x.nivel == null ? '' : x.nivel).trim()];
  if (fator == null) return { ok: false, motivo: 'sem_o_nivel_de_despacho_do_mes' };
  const vistos = valoresCheiosDoDia(dia, preco);
  if (!vistos.some((v) => _c(v) === _c(cheio))) avisos.push('valor cheio de R$ ' + cheio.toFixed(2) + ' não é dos vistos na tabela dessa data');
  return { ok: true, valor: _r(Math.round(_c(cheio) * fator + 1e-6)), regra: 'tabela', avisos };
}

/** Os valores cheios da tabela na vigência do dia; com o preço unitário, só os da coluna dele. */
function valoresCheiosDoDia(dia, preco) {
  const d = _dia(dia);
  if (!d) return [];
  if (d < TABELA_NOVA_DESDE) return TABELA_VISTA.ate_2026_06.slice();
  if (_num(preco) != null) return (preco > TETO_DA_FAIXA_DO_MEIO ? TABELA_OFICIAL.acima_de_199 : TABELA_OFICIAL.de_79_a_199).slice();
  return TABELA_OFICIAL.de_79_a_199.concat(TABELA_OFICIAL.acima_de_199);
}

/** O peso que o Magalu considera, em kg: o maior entre o real (g) e o cubado (cm³ da embalagem). null = sem nenhum dos dois. */
function pesoConsiderado(o) {
  const g = _num(o && o.pesoG), v = _num(o && o.cm3);
  const real = g != null && g > 0 ? g / 1000 : null, cubado = v != null && v > 0 ? v / 1e6 * CUBAGEM : null;
  return real == null && cubado == null ? null : Math.max(real || 0, cubado || 0);
}

/** O valor CHEIO da tabela oficial pro preço e o peso considerado. o: { preco (de R$ 79 pra cima), pesoKg, dia (de 01/07/2026 em diante) } → número | null */
function valorCheioPorPeso(o) {
  const preco = _num(o && o.preco), kg = _num(o && o.pesoKg), dia = _dia(o && o.dia);
  if (preco == null || preco < PISO_DA_TABELA || kg == null || !(kg > 0) || !dia || dia < TABELA_NOVA_DESDE) return null;
  const i = TABELA_OFICIAL.ate_kg.findIndex((t) => kg <= t + 1e-9);
  return (preco > TETO_DA_FAIXA_DO_MEIO ? TABELA_OFICIAL.acima_de_199 : TABELA_OFICIAL.de_79_a_199)[i];
}

/**
 * De um valor COBRADO (de R$ 79 pra cima), o valor cheio e o nível que o explicam — pra aprender com o pedido real:
 * o valor cheio daquele produto e o nível daquele mês. → [{ cheio, nivel }] (vazio = nenhum valor da tabela explica).
 */
function explicarCobrado(cobrado, dia) {
  const v = _num(cobrado);
  if (v == null || !(v > 0)) return [];
  const out = [];
  for (const cheio of valoresCheiosDoDia(dia)) {
    for (const nivel of Object.keys(NIVEIS)) if (Math.round(_c(cheio) * NIVEIS[nivel] + 1e-6) === _c(v)) out.push({ cheio, nivel });
  }
  return out;
}

/**
 * O que o Magalu desconta de um pedido inteiro.
 * o: { dia, pagamento, entrega, pctContrato, nivel, linhas: [{ precoUnitario, unidades, tarifaFixaPorUnidade, cheio }] }
 * → { ok: true, valor_itens, servicos, tarifa_fixa, tarifa (= serviços + fixa), coparticipacao, liquido, pct, avisos }
 * → { ok: false, falta: [...] }
 */
function custoDoPedido(o) {
  const x = o || {};
  const linhas = Array.isArray(x.linhas) ? x.linhas : [];
  if (!linhas.length) return { ok: false, falta: ['linhas'] };
  const falta = [], avisos = [];
  let itensC = 0, fixaC = 0, copC = 0;
  linhas.forEach((l, i) => {
    const n = linhas.length > 1 ? ' (linha ' + (i + 1) + ')' : '';
    const preco = _num(l && l.precoUnitario), un = l && l.unidades;
    if (preco == null || !(preco > 0) || !Number.isInteger(un) || un < 1) { falta.push('preço e unidades' + n); return; }
    itensC += _c(preco) * un;
    const f = tarifaFixa({ unidades: un, porUnidade: l.tarifaFixaPorUnidade, dia: x.dia });
    if (f.ok) { fixaC += _c(f.valor); f.avisos.forEach((a) => avisos.push(a + n)); } else falta.push('tarifa fixa: ' + f.motivo + n);
    const cp = coparticipacaoDaLinha({ precoUnitario: preco, unidades: un, dia: x.dia, entrega: x.entrega, cheio: l.cheio, nivel: x.nivel });
    if (cp.ok) { copC += _c(cp.valor); cp.avisos.forEach((a) => avisos.push(a + n)); } else falta.push('coparticipação: ' + cp.motivo + n);
  });
  const s = itensC > 0 ? servicos({ valorItens: _r(itensC), pctContrato: x.pctContrato, dia: x.dia, pagamento: x.pagamento }) : { ok: false, motivo: 'valor_dos_itens_invalido' };
  if (!s.ok) falta.push('serviços: ' + s.motivo);
  if (falta.length) return { ok: false, falta };
  s.avisos.forEach((a) => avisos.push(a));
  const servC = _c(s.valor);
  return { ok: true, valor_itens: _r(itensC), servicos: s.valor, tarifa_fixa: _r(fixaC), tarifa: _r(servC + fixaC), coparticipacao: _r(copC),
    liquido: _r(itensC - servC - fixaC - copC), pct: s.pct, avisos };
}

/* O REEMBOLSO DO VAPT quando quem paga a entrega é a loja (transportadora parceira ou envio próprio) — a política da página oficial, trazida pelo dono em 26/12/2026:
   https://magaluentregas.com.br/servicos/entrega-vapt › "Ver política de reembolso". Por PACOTE entregue no prazo e com a entrega confirmada; cai na Carteira Magalu
   10 dias depois, fora do pedido. Pacote com pelo menos um produto de até R$ 79: pela distância. Só com produtos acima disso: um valor só. */
const VAPT_REEMBOLSO = { ate: 79, por_distancia: [{ ate_km: 5, valor: 9.9 }, { ate_km: 10, valor: 14.9 }, { ate_km: null, valor: 16.9 }], acima: 4.9, dias: 10 };
/** o que o Magalu devolve num pacote de um produto deste preço → [menor, maior] (a distância só se sabe depois da venda) ou [valor]; sem preço, null */
function reembolsoVapt(preco) {
  if (typeof preco !== 'number' || !(preco > 0)) return null;
  if (preco > VAPT_REEMBOLSO.ate) return [VAPT_REEMBOLSO.acima];
  const v = VAPT_REEMBOLSO.por_distancia.map((x) => x.valor); return [Math.min(...v), Math.max(...v)];
}

module.exports = { VAPT_REEMBOLSO, reembolsoVapt, valorCheioPorPeso, pesoConsiderado, TABELA_OFICIAL, servicos, tarifaFixa, tarifasFixasDoDia, coparticipacaoDaLinha, ehVapt, ehFull, valoresCheiosDoDia, explicarCobrado, custoDoPedido,
  PIX_DESCONTO, TARIFA_FIXA, PISO_DA_TABELA, QUATRO_POR_CENTO_DESDE, TABELA_NOVA_DESDE, TABELA_VISTA, NIVEIS };
