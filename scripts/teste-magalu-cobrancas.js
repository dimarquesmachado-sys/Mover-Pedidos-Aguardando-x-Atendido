'use strict';
/* 24/12/2026 — as cobranças do Magalu (lib/magalu-cobrancas.js). O dono: "le todos e confronta se nosso dashboard de fato tá
   funcionando direito" … "Faça o conserto absoluto, total … fazer valer pra todas empresas, lib multiempresa".
   A RÉGUA (scripts/fixtures/magalu-regua-inventada.json) são pedidos INVENTADOS, com as contas feitas FORA da peça. Em 24/12 a
   mesma peça foi conferida contra os 457 pedidos reais do relatório (contagens em docs/MAGALU-COBRANCAS.md); o relatório saiu
   daqui em 25/12 — o repositório é público (Codex, item 19). Regra nova do Magalu: confira contra o relatório real FORA do
   repositório e acrescente aqui casos inventados. */
const assert = require('assert');
const M = require('../lib/magalu-cobrancas');
const P = require('./fixtures/magalu-regua-inventada.json').pedidos;
const c = (v) => Math.round(v * 100 + 1e-6);
assert.strictEqual(P.length, 54);
assert.ok(!/cpf|nome|endere|cep|telefone|email/i.test(Object.keys(P[0]).join(' ')), 'a régua não leva dado de comprador');

/* 1) o pedido inteiro, com o líquido ao centavo (a conta da tela "Ver cálculo de repasse e comissão"; valores inventados) */
{
  const G = (o) => M.custoDoPedido(Object.assign({ pctContrato: 14.8, entrega: 'Agência Magalu' }, o));
  let r = G({ dia: '2026-11-25', pagamento: 'Cartão de Crédito', nivel: 'sem', linhas: [{ precoUnitario: 800, unidades: 1, tarifaFixaPorUnidade: 5.5, cheio: 84.9 }] });
  assert.deepStrictEqual([r.servicos, r.tarifa_fixa, r.coparticipacao, r.liquido, r.tarifa], [118.4, 5.5, 84.9, 591.2, 123.9]);
  r = G({ dia: '2026-11-25', pagamento: 'Carnê Digital MagaluPay', nivel: 'sem', linhas: [{ precoUnitario: 62.5, unidades: 1, tarifaFixaPorUnidade: 5 }] });
  assert.deepStrictEqual([r.servicos, r.tarifa_fixa, r.coparticipacao, r.liquido], [9.25, 5, 2.5, 45.75]);
  r = G({ dia: '2026-11-25', pagamento: 'Cartão de Crédito', nivel: 'sem', linhas: [{ precoUnitario: 800, unidades: 2, tarifaFixaPorUnidade: 5.5, cheio: 145.9 }] });
  assert.deepStrictEqual([r.valor_itens, r.servicos, r.tarifa_fixa, r.coparticipacao, r.liquido], [1600, 236.8, 11, 145.9, 1206.3]);
  r = G({ dia: '2026-10-13', pagamento: 'Pix', nivel: '50', linhas: [{ precoUnitario: 1250, unidades: 1, tarifaFixaPorUnidade: 5.5, cheio: 84.9 }] });
  assert.deepStrictEqual([r.servicos, r.tarifa_fixa, r.coparticipacao, r.liquido], [185, 5.5, 42.45, 1017.05]);
  r = G({ dia: '2026-10-09', pagamento: 'Pix', nivel: '25', linhas: [{ precoUnitario: 150, unidades: 2, tarifaFixaPorUnidade: 5, cheio: 50.9 }] });
  assert.deepStrictEqual([r.servicos, r.tarifa_fixa, r.coparticipacao, r.liquido], [44.4, 10, 38.18, 207.42]);
  assert.deepStrictEqual(r.avisos, []);
  /* pedido com um item barato e um caro: 4% do barato + a tabela do caro com o nível do mês */
  r = G({ dia: '2026-08-06', pagamento: 'Pix', nivel: '50', linhas: [{ precoUnitario: 40, unidades: 1, tarifaFixaPorUnidade: 5 }, { precoUnitario: 260, unidades: 1, tarifaFixaPorUnidade: 5, cheio: 54.9 }] });
  assert.deepStrictEqual([r.valor_itens, r.tarifa_fixa, r.coparticipacao], [300, 10, 29.05]);
}

/* 2) SERVIÇOS — 14,80% do preço cheio (13,76% no Pix de 28/01 a 12/04), contra a régua */
{
  let exato = 0, umCentavo = 0;
  for (const o of P) {
    const r = M.servicos({ valorItens: o.valor_itens, pctContrato: 14.8, dia: o.dia, pagamento: o.pagamento });
    assert.ok(r.ok);
    const d = Math.abs(c(r.valor) - c(o.servicos));
    if (d === 0) exato++;
    if (d <= 1) umCentavo++;
  }
  assert.deepStrictEqual([exato, umCentavo], [35, 54], 'serviços: 35 de 54 exatos e todos a até 1 centavo (as três linhas do Magalu arredondam cada uma)');
  /* o Pix do intervalo: TODA venda no Pix pagou 1,04 ponto a menos; fora dele, e nas outras formas, o contrato cheio */
  const S = (dia, pagamento) => M.servicos({ valorItens: 1000, pctContrato: 14.8, dia, pagamento });
  assert.deepStrictEqual([S('2026-01-27', 'Pix').valor, S('2026-01-28', 'Pix').valor, S('2026-04-12', 'Pix').valor, S('2026-04-13', 'Pix').valor], [148, 137.6, 137.6, 148]);
  assert.deepStrictEqual([S('2026-03-01', 'Cartão de Crédito').valor, S('2026-03-01', 'pix').pct, S('2026-03-01', 'Pix').avisos.length, S('2026-06-01', 'Pix').avisos.length], [148, 13.76, 1, 0]);
  /* (Codex #1733) no intervalo do Pix, sem a forma de pagamento NÃO há número (14,80 ou 13,76?); fora dele não precisa */
  for (const pg of [undefined, null, '', '   ']) assert.deepStrictEqual(M.servicos({ valorItens: 1000, pctContrato: 14.8, dia: '2026-03-01', pagamento: pg }), { ok: false, motivo: 'sem_a_forma_de_pagamento' }, 'pagamento ' + JSON.stringify(pg));
  assert.deepStrictEqual(M.servicos({ valorItens: 1000, pctContrato: 14.8, dia: '2026-01-28' }), { ok: false, motivo: 'sem_a_forma_de_pagamento' });
  assert.deepStrictEqual(M.servicos({ valorItens: 1000, pctContrato: 14.8, dia: '2026-04-12' }), { ok: false, motivo: 'sem_a_forma_de_pagamento' });
  assert.strictEqual(M.servicos({ valorItens: 1000, pctContrato: 14.8, dia: '2026-01-27' }).valor, 148);
  assert.strictEqual(M.servicos({ valorItens: 1000, pctContrato: 14.8, dia: '2026-04-13' }).valor, 148);
  assert.strictEqual(S('2026-03-01', ' PIX ').valor, 137.6, 'a forma com espaço e maiúscula é a mesma');
  assert.deepStrictEqual(M.custoDoPedido({ dia: '2026-03-01', entrega: 'Agência Magalu', pctContrato: 14.8, nivel: 'sem', linhas: [{ precoUnitario: 947.9, unidades: 1, tarifaFixaPorUnidade: 5, cheio: 77.9 }] }),
    { ok: false, falta: ['serviços: sem_a_forma_de_pagamento'] }, 'o pedido sem a forma de pagamento, no intervalo, não tem total');
  /* o percentual é do CONTRATO da empresa: sem ele não há número */
  for (const p of [undefined, null, 0, -1, 100, '14.8', NaN]) assert.deepStrictEqual(M.servicos({ valorItens: 100, pctContrato: p, dia: '2026-11-01' }), { ok: false, motivo: 'sem_o_percentual_do_contrato' }, 'pct ' + p);
  assert.strictEqual(M.servicos({ valorItens: 100, pctContrato: 18, dia: '2026-11-01' }).valor, 18, 'Moda e Relógios: 18%');
  for (const v of [0, -5, null, '100']) assert.deepStrictEqual(M.servicos({ valorItens: v, pctContrato: 14.8, dia: '2026-11-01' }), { ok: false, motivo: 'valor_dos_itens_invalido' });
  for (const d of [undefined, '01/11/2026', '2026', 20261101]) assert.deepStrictEqual(M.servicos({ valorItens: 100, pctContrato: 14.8, dia: d }), { ok: false, motivo: 'dia_invalido' });
}

/* 3) TARIFA FIXA — por unidade, do produto; os valores vistos por vigência explicam 53 dos 54 pedidos (um foi inventado com R$ 4,00, que não é de vigência nenhuma) */
{
  let ok = 0;
  for (const o of P) if (M.tarifasFixasDoDia(o.dia).some((v) => c(v) === c(Math.round(o.tarifa_fixa / o.unidades * 100) / 100))) ok++;
  assert.strictEqual(ok, 53);
  assert.deepStrictEqual(M.tarifasFixasDoDia('2026-09-09'), [5, 3]);
  assert.deepStrictEqual(M.tarifasFixasDoDia('2026-09-10'), [5, 5.5]);
  assert.strictEqual(M.tarifasFixasDoDia('ontem'), null);
  assert.deepStrictEqual(M.tarifaFixa({ unidades: 2, porUnidade: 5.5, dia: '2026-11-25' }), { ok: true, valor: 11, por_unidade: 5.5, avisos: [] });
  assert.strictEqual(M.tarifaFixa({ unidades: 15, porUnidade: 3, dia: '2026-07-16' }).valor, 45);
  /* sem a tarifa do PRODUTO não há número — e a resposta diz quais valores existem naquele dia */
  assert.deepStrictEqual(M.tarifaFixa({ unidades: 1, dia: '2026-11-25' }), { ok: false, motivo: 'sem_a_tarifa_fixa_do_produto', valores_do_dia: [5, 5.5] });
  assert.deepStrictEqual(M.tarifaFixa({ unidades: 1, porUnidade: -1, dia: '2026-11-25' }).ok, false);
  /* valor que não é dos vistos naquela data: vale (é o que o produto pagou), com aviso */
  const estranho = M.tarifaFixa({ unidades: 1, porUnidade: 5.5, dia: '2026-08-01' });
  assert.ok(estranho.ok && estranho.valor === 5.5 && /não é das vistas/.test(estranho.avisos[0]));
  for (const u of [0, 1.5, '2', null]) assert.deepStrictEqual(M.tarifaFixa({ unidades: u, porUnidade: 5, dia: '2026-11-25' }), { ok: false, motivo: 'unidades_invalidas' });
  assert.deepStrictEqual(M.tarifaFixa({ unidades: 1, porUnidade: 5, dia: 'x' }), { ok: false, motivo: 'dia_invalido' });
}

/* 4) COPARTICIPAÇÃO, ITEM ABAIXO DE R$ 79 — zero até 30/06; 4% da linha desde 01/07 na Agência; VAPT não cobra */
{
  const vivos = P.filter((o) => !o.cancelado && o.skus.length === 1 && o.valor_itens / o.unidades < 79);
  const antes = vivos.filter((o) => o.dia < '2026-07-01');
  assert.deepStrictEqual([antes.length, antes.filter((o) => o.coparticipacao === 0).length], [13, 13], 'até junho: nenhum item abaixo de R$ 79 pagou coparticipação');
  let ag = 0, agBate = 0, vapt = 0, vaptBate = 0;
  for (const o of vivos.filter((x) => x.dia >= '2026-07-01')) {
    const r = M.coparticipacaoDaLinha({ precoUnitario: o.valor_itens / o.unidades, unidades: o.unidades, dia: o.dia, entrega: o.entrega });
    assert.ok(r.ok && r.regra === 'abaixo_do_piso');
    const bate = c(r.valor) === c(o.coparticipacao);
    if (/^VAPT/.test(o.entrega)) { vapt++; if (bate) vaptBate++; } else { ag++; if (bate) agBate++; }
  }
  assert.deepStrictEqual([ag, agBate, vapt, vaptBate], [12, 11, 5, 5], 'desde julho: 11 de 12 na Agência ao centavo (um foi inventado zerado, como os da virada de julho); VAPT 5 de 5 sem cobrança');
  const L = (o) => M.coparticipacaoDaLinha(Object.assign({ precoUnitario: 39.9, unidades: 1, dia: '2026-11-24', entrega: 'Agência Magalu' }, o));
  assert.deepStrictEqual(L({}), { ok: true, valor: 1.6, regra: 'abaixo_do_piso', avisos: [] });
  assert.strictEqual(L({ unidades: 15, dia: '2026-07-16' }).valor, 23.94, '4% é da LINHA (15 × 39,90), não arredondado por unidade');
  assert.strictEqual(L({ dia: '2026-06-30' }).valor, 0);
  assert.strictEqual(L({ dia: '2026-07-01' }).valor, 1.6);
  assert.strictEqual(L({ precoUnitario: 78.99 }).valor, 3.16);
  assert.strictEqual(L({ precoUnitario: 78.99 }).regra, 'abaixo_do_piso');
  for (const e of ['VAPT', 'VAPT Envio Próprio', 'vapt']) { const r = L({ entrega: e }); assert.ok(r.ok && r.valor === 0 && /VAPT/.test(r.avisos[0]), e); }
  /* desde julho, sem saber a entrega não há número (antes de julho não importa: era zero pra todas) */
  assert.deepStrictEqual(L({ entrega: undefined }), { ok: false, motivo: 'sem_o_tipo_de_entrega' });
  assert.strictEqual(L({ entrega: undefined, dia: '2026-05-01' }).valor, 0);
  /* (Codex #1733) só espaços = não informado; o rótulo é aparado */
  for (const e of ['   ', null, '\t']) assert.deepStrictEqual(L({ entrega: e }), { ok: false, motivo: 'sem_o_tipo_de_entrega' }, JSON.stringify(e));
  for (const e of [' VAPT ', ' vapt envio próprio\n']) { const r = L({ entrega: e }); assert.ok(r.ok && r.valor === 0, JSON.stringify(e)); }
  assert.strictEqual(L({ entrega: ' Agência Magalu ' }).valor, L({ entrega: 'Agência Magalu' }).valor);
}

/* 5) COPARTICIPAÇÃO, ITEM DE R$ 79 PRA CIMA — o valor cheio da tabela × o nível do mês explica todos */
{
  const tab = P.filter((o) => !o.cancelado && o.skus.length === 1 && o.valor_itens / o.unidades >= 79 && o.coparticipacao > 0);
  const nivelDoMes = {};
  let explicados = 0;
  for (const o of tab) {
    const e = M.explicarCobrado(o.coparticipacao, o.dia);
    if (!e.length) continue;
    explicados++;
    const m = o.dia.slice(0, 7); nivelDoMes[m] = nivelDoMes[m] || new Set(); e.forEach((x) => nivelDoMes[m].add(x.nivel));
    /* e a volta: o valor cheio com o nível dá o cobrado */
    assert.strictEqual(M.coparticipacaoDaLinha({ precoUnitario: 100, unidades: 1, dia: o.dia, cheio: e[0].cheio, nivel: e[0].nivel }).valor, o.coparticipacao);
  }
  assert.deepStrictEqual([tab.length, explicados], [22, 22]);
  /* UM nível por mês — o desconto é do mês da loja, não do pedido */
  const niveis = {}; for (const m of Object.keys(nivelDoMes).sort()) niveis[m] = Array.from(nivelDoMes[m]).join('|');
  assert.deepStrictEqual(niveis, { '2026-01': '50', '2026-02': 'sem', '2026-03': '25', '2026-04': 'sem', '2026-05': '25', '2026-06': '50', '2026-07': '50', '2026-08': '25', '2026-09': 'sem', '2026-10': '50', '2026-11': 'sem' });
  const L = (o) => M.coparticipacaoDaLinha(Object.assign({ precoUnitario: 1499.9, unidades: 1, dia: '2026-11-03', cheio: 84.9, nivel: 'sem' }, o));
  assert.deepStrictEqual(L({}), { ok: true, valor: 84.9, regra: 'tabela', avisos: [] });
  assert.deepStrictEqual([L({ nivel: '50' }).valor, L({ nivel: '25' }).valor, L({ nivel: 50 }).valor], [42.45, 63.68, 42.45]);
  assert.strictEqual(L({ cheio: 42.9, nivel: '25', dia: '2026-05-04' }).valor, 32.18);
  assert.strictEqual(L({ precoUnitario: 79 }).regra, 'tabela', 'R$ 79,00 já é da tabela');
  assert.strictEqual(L({ unidades: 2, cheio: 145.9 }).valor, 145.9, 'o valor cheio é do PACOTE da linha (2 pernas: 145,90), não multiplica pelas unidades');
  /* a tabela subiu em 01/07: valor da antiga numa data da nova (e o contrário) vale, com aviso */
  assert.deepStrictEqual(L({ cheio: 77.9 }).avisos.length, 1);
  assert.deepStrictEqual(L({ cheio: 84.9, dia: '2026-06-30' }).avisos.length, 1);
  assert.deepStrictEqual(L({ cheio: 77.9, dia: '2026-06-30' }).avisos, []);
  assert.ok(M.valoresCheiosDoDia('2026-07-01').includes(84.9) && !M.valoresCheiosDoDia('2026-06-30').includes(84.9));
  /* o que não se sabe não vira número: o dashboard usava "50% de desconto" e a tabela antiga pra tudo */
  for (const v of [undefined, null, 0, -1, '84.9']) assert.deepStrictEqual(L({ cheio: v }), { ok: false, motivo: 'sem_o_valor_cheio_da_faixa_de_peso' }, 'cheio ' + v);
  for (const n of [undefined, null, '', 'padrao', '75', 0]) assert.deepStrictEqual(L({ nivel: n }), { ok: false, motivo: 'sem_o_nivel_de_despacho_do_mes' }, 'nível ' + n);
  for (const p of [0, null, '100']) assert.deepStrictEqual(L({ precoUnitario: p }), { ok: false, motivo: 'preco_invalido' });
  assert.deepStrictEqual(L({ unidades: 0 }), { ok: false, motivo: 'unidades_invalidas' });
  assert.deepStrictEqual(L({ dia: 'x' }), { ok: false, motivo: 'dia_invalido' });
  assert.deepStrictEqual(M.explicarCobrado(32.18, '2026-05-04'), [{ cheio: 42.9, nivel: '25' }]);
  assert.deepStrictEqual(M.explicarCobrado(42.45, '2026-10-13'), [{ cheio: 84.9, nivel: '50' }]);
  assert.deepStrictEqual(M.explicarCobrado(48.9, '2026-11-03'), [], 'R$ 48,90 (o que o dashboard lançava pra tosquiadeira, que paga 84,90) não é valor da tabela em nível nenhum');
  assert.deepStrictEqual(M.explicarCobrado(17.95, '2026-11-02'), [{ cheio: 35.9, nivel: '50' }]);
  assert.deepStrictEqual(M.explicarCobrado(0, '2026-11-02'), []);
}

/* 6) O PEDIDO INTEIRO — falta de qualquer parcela é ok:false com a lista, nunca um total parcial */
{
  const base = { dia: '2026-11-25', pagamento: 'Pix', entrega: 'Agência Magalu', pctContrato: 14.8, nivel: 'sem', linhas: [{ precoUnitario: 947.9, unidades: 1, tarifaFixaPorUnidade: 5.5, cheio: 84.9 }] };
  const G = (o) => M.custoDoPedido(Object.assign({}, base, o));
  assert.strictEqual(G({}).ok, true);
  assert.deepStrictEqual(G({ pctContrato: undefined }), { ok: false, falta: ['serviços: sem_o_percentual_do_contrato'] });
  assert.deepStrictEqual(G({ nivel: undefined }), { ok: false, falta: ['coparticipação: sem_o_nivel_de_despacho_do_mes'] });
  assert.deepStrictEqual(G({ linhas: [{ precoUnitario: 947.9, unidades: 1 }] }), { ok: false, falta: ['tarifa fixa: sem_a_tarifa_fixa_do_produto', 'coparticipação: sem_o_valor_cheio_da_faixa_de_peso'] });
  assert.deepStrictEqual(G({ linhas: [] }), { ok: false, falta: ['linhas'] });
  assert.deepStrictEqual(G({ linhas: [{ precoUnitario: 0, unidades: 1 }] }).falta, ['preço e unidades', 'serviços: valor_dos_itens_invalido']);
  const dois = G({ linhas: [{ precoUnitario: 34.9, unidades: 1, tarifaFixaPorUnidade: 5 }, { precoUnitario: 237.9, unidades: 1 }] });
  assert.deepStrictEqual(dois.falta, ['tarifa fixa: sem_a_tarifa_fixa_do_produto (linha 2)', 'coparticipação: sem_o_valor_cheio_da_faixa_de_peso (linha 2)']);
  assert.ok(!('liquido' in dois));
  assert.deepStrictEqual(M.custoDoPedido(null), { ok: false, falta: ['linhas'] });
  /* a tarifa do pedido é serviços + fixa (o que o dashboard grava como "comissão"); o frete é a coparticipação */
  const r = G({});
  assert.strictEqual(c(r.tarifa), c(r.servicos) + c(r.tarifa_fixa));
  assert.strictEqual(c(r.liquido), c(r.valor_itens) - c(r.tarifa) - c(r.coparticipacao));
  assert.strictEqual(G({ dia: '2026-03-01', nivel: 'sem', linhas: [{ precoUnitario: 947.9, unidades: 1, tarifaFixaPorUnidade: 5, cheio: 77.9 }] }).pct, 13.76);
}
console.log('ok — cobranças do Magalu: serviços, tarifa fixa, 4% abaixo de R$ 79 (zero até junho; VAPT não paga) e a tabela × nível do mês contra 54 pedidos inventados, o pedido inteiro ao centavo, e o que falta nunca vira número');
